import React, {useState} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { API_URL } from '../api.js'

const MIN_PASSWORD = 8 // the server's limit

export const Form = ({formType,fieldArr,backendURL,setLogged,setUserId}) => {
    // here I need to create the default field dictionary 
    const defaultDictState = {}
    const navigate = useNavigate()

    for (let i = 0 ; i < fieldArr.length ; i++){
        defaultDictState[fieldArr[i].toLowerCase()] = '';
    }

    const [formData , setFormData] = useState(defaultDictState);
    const [message, setMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Login takes any password: older accounts may have a shorter one
    const rules = backendURL === 'register' ? {
        Password: { text: `At least ${MIN_PASSWORD} characters.`, minLength: MIN_PASSWORD },
        Username: { text: 'Without @.', pattern: '[^@]*' },
    } : {}

    const handleChange = (e) => {
        const {name , value} = e.target;
        setFormData( { ...formData , [name] : value});
    }


    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        setMessage(null);
        

        try {
            if (formData['confirm password'] && formData['confirm password'] !== formData['password'] ){
                throw new Error("The two passwords do not match.")
            }
            const response = await fetch(`${API_URL}/${backendURL}`, {
                method : 'POST',
                credentials : 'include',
                headers : {
                    'Content-Type' : 'application/json'
                },
                body : JSON.stringify(formData),
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok){
                throw new Error(result.error || 'The server returned an error')
            }

            if (backendURL === 'login'){
                // The token is in an HttpOnly cookie; this also confirms the browser stored it
                const userResponse = await fetch(`${API_URL}/userId`, { credentials: 'include' })
                if (!userResponse.ok){
                    throw new Error('Login was not saved. Please check that cookies are allowed.')
                }
                const { userId } = await userResponse.json()
                setUserId(userId)
                setLogged(true)
                navigate("/problems")
            } else {
                setMessage({type: 'success', text: "Account created. You can log in now."});
            }
        } catch (error) {
            setMessage({type : 'error', text: error.message});
            console.error('Submission Error:' , error.message);
            
        } finally {
            setIsSubmitting(false);
            setFormData(defaultDictState);
        }
    }


    return (
        <div className="mx-auto max-w-sm px-4 py-12">
            <h1 className="text-xl font-semibold">{formType}</h1>
            <form action={`/${backendURL}`} method="POST" onSubmit={handleSubmit} className="mt-6 space-y-4">
                {fieldArr.map((field) => (
                    <div key={field}>
                        <label htmlFor={field} className="mb-1 block font-medium">{field}</label>
                        <input type={field.toLowerCase().includes('password') ? 'password' : 'text'}
                                id={field}
                                name={field.toLowerCase()}
                                value={formData[field.toLowerCase()]}
                                onChange={handleChange}
                                disabled={isSubmitting}
                                required
                                minLength={rules[field]?.minLength}
                                pattern={rules[field]?.pattern}
                                aria-describedby={rules[field] ? `${field}-rule` : undefined}
                                className="field"
                        />
                        {rules[field] && <p id={`${field}-rule`} className="mt-1 text-muted">{rules[field].text}</p>}
                    </div>
                ))}
                <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full py-2">
                    {isSubmitting ? 'Please wait...' : formType}
                </button>
            </form>
            <div role="status">
                {message && (
                    <p className={`mt-4 rounded border px-3 py-2 ${message.type === 'success' ? 'border-success text-success' : 'border-danger text-danger'}`}>
                        {message.text}
                    </p>
                )}
            </div>
            <p className="mt-6 text-muted">
                {backendURL === 'login'
                    ? <>No account yet? <Link to="/register" className="link">Create account</Link></>
                    : <>Already have an account? <Link to="/login" className="link">Log in</Link></>}
            </p>
        </div>
    )
};

export const LoginForm = ({setLogged, setUserId}) => {
  return <Form formType="Log in" fieldArr={["Username/E-Mail","Password"]} backendURL="login" setLogged={setLogged} setUserId={setUserId}/>  
};
export const RegisterForm = () => {
    return <Form formType="Create account" fieldArr={["E-Mail","Password","Confirm Password","Username"]} backendURL="register" />  
  };
